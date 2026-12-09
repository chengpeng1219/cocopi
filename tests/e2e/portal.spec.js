import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cocopi-language', 'zh-hans');
  });
});

test('new workspace starts empty instead of loading a starter program', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__COCOPI_BLOCKLY_WORKSPACE__?.getAllBlocks(false).length || 0
      )
    )
    .toBe(0);
  await expect(page.locator('.blockly-python-area')).toHaveValue('');
});

test('right inspector switches between Python, terminal and serial data', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  const pythonTab = page.getByRole('tab', { name: 'Python 源代码' });
  const terminalTab = page.getByRole('tab', { name: '终端交互窗' });
  const serialTab = page.getByRole('tab', { name: '串口数据显示' });

  await expect(pythonTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#blockly-python-source')).toBeVisible();
  await expect(page.locator('[data-python-line-number="1"]')).toHaveText('1');
  await page.getByRole('button', { name: '可编辑' }).click();
  const codeArea = page.locator('.blockly-python-area');
  await codeArea.fill(
    Array.from({ length: 80 }, (_, index) => `print("${index + 1}")`).join('\n')
  );
  await expect(page.locator('[data-python-line-number="80"]')).toHaveText('80');
  await codeArea.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await expect
    .poll(() =>
      page
        .locator('[data-python-line-numbers="true"]')
        .evaluate((element) => element.scrollTop)
    )
    .toBeGreaterThan(0);

  await terminalTab.click();
  await expect(terminalTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#blockly-terminal')).toBeVisible();
  await expect(page.getByLabel('Linux Shell 命令')).toBeVisible();

  await serialTab.click();
  await expect(serialTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#blockly-serial-data')).toBeVisible();
  await expect(page.getByText('暂未收到串口数据')).toBeVisible();
});

test('toolbox expands for long labels and inspector defaults to 500px', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await expect
    .poll(() =>
      page
        .locator('.blockly-inspector')
        .evaluate((element) => Math.round(element.getBoundingClientRect().width))
    )
    .toBe(500);

  const toolbox = page.locator('.blockly-left-order');
  const defaultWidth = await toolbox.evaluate(
    (element) => element.getBoundingClientRect().width
  );
  expect(defaultWidth).toBe(150);

  await page.locator('[data-toolbox-category="人工智能"]').click();
  await expect
    .poll(() =>
      toolbox.evaluate((element) => element.getBoundingClientRect().width)
    )
    .toBeGreaterThan(150);
  const gaps = await page.evaluate(() => {
    const toolboxRect = document
      .querySelector('.blockly-left-order')
      .getBoundingClientRect();
    const editorRect = document
      .querySelector('.blockly-editor-card')
      .getBoundingClientRect();
    const inspectorRect = document
      .querySelector('.blockly-inspector')
      .getBoundingClientRect();
    return [
      editorRect.left - toolboxRect.right,
      inspectorRect.left - editorRect.right
    ];
  });
  expect(gaps[0]).toBeGreaterThanOrEqual(9);
  expect(gaps[0]).toBeLessThanOrEqual(11);
  expect(gaps[1]).toBeGreaterThanOrEqual(9);
  expect(gaps[1]).toBeLessThanOrEqual(11);

  const labels = page.locator('[data-toolbox-sublabel]');
  const labelCount = await labels.count();
  expect(labelCount).toBeGreaterThan(0);
  for (let index = 0; index < labelCount; index += 1) {
    const { clientWidth, scrollWidth } = await labels
      .nth(index)
      .evaluate((element) => ({
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth
      }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
  }
});

test('App Square opens a featured app in the block editor', async ({ page }) => {
  await page.goto('/?lang=zh-hans#square');
  await expect(
    page.getByRole('heading', { name: '应用广场', exact: true })
  ).toBeVisible();
  await expect(
    page.locator('img[src*="08-face-detection-sample.png"]').first()
  ).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '下载项目' }).first().click()
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xml$/);

  await page
    .getByRole('button', { name: /查看应用: 实时人脸检测/ })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('实时人脸检测');
  await dialog.getByRole('button', { name: '应用到积木区' }).click();

  await expect(page.locator('.blocklySvg')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__COCOPI_BLOCKLY_WORKSPACE__?.getAllBlocks(false).length || 0
      )
    )
    .toBeGreaterThan(0);
  await expect(page.getByText('已从应用广场载入：实时人脸检测')).toBeVisible();
});

test('anonymous sharing publishes a program to App Square', async ({ page }) => {
  const title = `匿名串口测试-${Date.now()}`;
  const marker = `广场测试程序-${Date.now()}`;
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.evaluate(async (xmlMarker) => {
    await window.__COCOPI_WORKSPACE_API__.importXml(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="serial_comm_print" x="20" y="20">
          <value name="serial_comm_input">
            <shadow type="text">
              <field name="TEXT">${xmlMarker}</field>
            </shadow>
          </value>
        </block>
      </xml>
    `);
  }, marker);

  await page
    .getByRole('button', { name: '分享当前程序到应用广场' })
    .click();
  const dialog = page.getByRole('dialog', { name: '分享到应用广场' });
  await dialog.getByLabel('应用名称').fill(title);
  await dialog.getByLabel('一句话介绍').fill('从浏览器匿名分享的测试应用');
  await dialog.getByRole('button', { name: '发布到广场' }).click();
  await expect(dialog).toContainText('已提交审核');
  await expect(dialog).toContainText('等待人工审核');
  await dialog.getByRole('button', { name: '完成' }).click();
  await expect(dialog).toBeHidden();
});

test('administrator approves a pending App Square submission', async ({
  page
}) => {
  const title = `待审核网络应用-${Date.now()}`;
  const submission = await page.request.post('/api/app-square', {
    data: {
      title,
      description: '需要人工审核的网络请求程序',
      category: 'other',
      tags: '审核,网络',
      blocklyXml:
        '<xml><block type="controls_if"></block></xml>',
      code:
        `# ${title}\nimport requests\n\nprint(requests.get("https://example.com").status_code)\n`
    }
  });
  expect(submission.status()).toBe(201);
  const submitted = await submission.json();
  expect(submitted.project.status).toBe('pending');

  await page.goto('/?lang=zh-hans#square-admin');
  const tokenInput = page.getByLabel('管理员令牌');
  await expect(tokenInput).toHaveValue('cocopi-local-review');
  await tokenInput.fill('test-app-square-admin');
  await page.getByRole('button', { name: '加载审核队列' }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '批准' }).first().click();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);

  await page.goto('/?lang=zh-hans#square');
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
});

test('detailed Chinese guide renders Markdown sections, images and table of contents', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#guide');
  await expect(
    page.getByRole('heading', { name: 'CocoPi2 详细使用手册' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '第一次连接设备', exact: true })
  ).toBeVisible();
  await expect(
    page.locator('img[src*="guide-assets/cocopi-platform-user-guide/01-overview.png"]')
  ).toBeVisible();
  await expect(page.getByText('## 平台是什么', { exact: true })).toHaveCount(0);

  const guideNav = page.locator(
    'nav[aria-label="使用说明详细目录"]'
  );
  await guideNav
    .getByRole('button', { name: '蓝牙通信完整教程', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: '蓝牙通信完整教程', exact: true })
  ).toBeInViewport();
});

test('detailed guide mobile table of contents opens and jumps to a section', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?lang=zh-hans#guide');
  await page
    .getByRole('button', { name: '打开使用说明目录', exact: true })
    .click();
  const toc = page.getByRole('dialog', { name: '使用说明目录' });
  await expect(toc).toBeVisible();
  await toc
    .getByRole('button', { name: '第一次连接设备', exact: true })
    .click();
  await expect(toc).toBeHidden();
  await expect(
    page.getByRole('heading', { name: '第一次连接设备', exact: true })
  ).toBeInViewport();
  const widths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth
  }));
  expect(widths.document).toBe(widths.viewport);
});

test('desktop guide table of contents scrolls independently inside the viewport', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 760 });
  await page.goto('/?lang=zh-hans#guide');
  await page.getByRole('heading', { name: 'CocoPi2 详细使用手册' }).waitFor();
  await page.evaluate(() => {
    document.getElementById('阅读说明')?.scrollIntoView({ block: 'start' });
  });
  const tocBox = page
    .locator('nav[aria-label="使用说明详细目录"]')
    .locator('xpath=..');
  const initial = await tocBox.evaluate((element) => {
    const main = document.querySelector('main');
    return {
      box: element.getBoundingClientRect().toJSON(),
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      scrollTop: element.scrollTop,
      mainScrollTop: main.scrollTop
    };
  });
  expect(initial.box.bottom).toBeLessThanOrEqual(760);
  expect(initial.scrollHeight).toBeGreaterThan(initial.clientHeight);

  const box = await tocBox.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 2000);
  await expect
    .poll(() =>
      tocBox.evaluate((element) => ({
        moved: element.scrollTop > 0,
        atEnd:
          Math.ceil(element.scrollTop + element.clientHeight) >=
          element.scrollHeight - 1
      }))
    )
    .toEqual({ moved: true, atEnd: true });
  const mainScrollAfter = await page.evaluate(
    () => document.querySelector('main').scrollTop
  );
  expect(mainScrollAfter).toBe(initial.mainScrollTop);

  await page.evaluate(() => {
    const main = document.querySelector('main');
    main.scrollTop = main.scrollHeight;
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const main = document.querySelector('main');
        main.scrollTop = main.scrollHeight;
        const article = document.querySelector('article');
        const toc = document.querySelector(
          'nav[aria-label="使用说明详细目录"]'
        ).parentElement;
        const articleBottom = Math.round(
          article.getBoundingClientRect().bottom
        );
        const tocBottom = Math.round(toc.getBoundingClientRect().bottom);
        const viewportBottom = Math.round(
          main.getBoundingClientRect().bottom
        );
        return (
          Math.abs(articleBottom - tocBottom) <= 3 &&
          viewportBottom - articleBottom >= 10
        );
      })
    )
    .toBe(true);
});

test('rapid category changes keep the latest selected flyout', async ({ page }) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.locator('button[title="人工智能"]').click();
  await page.locator('button[title="AI 视觉"]').click();
  await page.locator('button[title="逻辑"]').click();

  await expect(page.locator('button[title="逻辑"]')).toHaveClass(
    /bg-accent-soft/
  );
  const flyout = page.locator('.blocklyFlyout.blocklyToolboxFlyout');
  await expect(flyout).toContainText('如果');
  await expect(flyout).not.toContainText(
    '初始化图像分类模型'
  );
});

test('all reference toolbox additions load definitions and generators', async ({
  page
}) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  const scan = await page.evaluate(async () => {
    const kit = await import('/src/lib/maixcam2Kit.js');
    await kit.ensureMaixcam2Categories([
      'catTime',
      'catFiles',
      'catSerialComm',
      'catAI',
      'ExtendedFunction',
      'AI',
      'catIot',
      'catExtensions'
    ]);
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const serial = workspace.newBlock('serial_write_data');
    serial.initSvg();
    serial.render();
    serial.moveBy(80, 80);
    const initErrors = [];
    for (const type of [
      'serial_write_data_coco',
      'serial_read_data_setup',
      'serial_read_data_setup_arduino',
      'serial_send_data_to_microbit',
      'serial_send_data_to_control_panel',
      'serial_send_data_to_arduino',
      'iot_led_matrix_color_picker',
      'esp32_main_controller_led_strip_setup',
      'esp32_main_controller_led_strip_set',
      'led_strip_show_above',
      'led_strip_color_rgb',
      'esp32_main_controller_set_buzzer_init',
      'esp32_main_controller_set_buzzer',
      'esp32_main_controller_turn_off_buzzer',
      'esp32_main_controller_turn_off_buzzer_music',
      'v831_room_water_temperature',
      'v831_set_real_time_clock',
      'v831_real_time_clock',
      'v831_service_cococloud',
      'iot_service_cococloud_read',
      'iot_service_cococloud_read_data'
    ]) {
      try {
        const block = workspace.newBlock(type);
        block.initSvg();
        block.render();
        block.dispose(true);
      } catch (error) {
        initErrors.push(`${type}: ${error.message}`);
      }
    }
    return {
      ...kit.scanMaixcam2ToolboxDefinitions(),
      initErrors
    };
  });

  expect(scan.total).toBe(453);
  expect(scan.missingBlocks).toEqual([]);
  expect(scan.missingGenerators).toEqual([]);
  expect(scan.initErrors).toEqual([]);
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /SERIAL_TX = uart\.UART\("\/dev\/ttyS4", 115200\)/
  );

  await page.locator('button[title="文件"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('创建文件');
  await page.locator('button[title="串口通信"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('通过串口获取数据');
  await page.locator('button[title="物联网"]').click();
  await expect(
    page.locator('button[title="IFTTT 与 ThingSpeak"]')
  ).toHaveCount(0);
  await page.locator('button[title="Wi-Fi"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('连接 WiFi 网络');
  await page.locator('button[title="扩展模块"]').click();
  await page.locator('button[title="灯带"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('LED');
  await page.locator('button[title="基础硬件"]').click();
  await page.locator('button[title="系统"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('关机');
  await page.locator('button[title="人工智能"]').click();
  await page.locator('button[title="AI 听觉"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('初始化 SenseVoice 语音识别模型');
  await page.locator('button[title="物联网"]').click();
  await page.locator('button[title="Web 服务"]').click();
  expect(pageErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const item =
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getToolbox()
          .getSelectedItem();
      return {
        name: item?.getName(),
        contentCount: item?.getContents().length
      };
    })
  ).toEqual({ name: 'Web 服务', contentCount: 11 });
  expect(
    await page.locator('.blocklyFlyout.blocklyToolboxFlyout').count()
  ).toBe(1);
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('初始化天气');
  await page.locator('button[title="云端"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('CocoCloud');
  await page.locator('button[title="扩展模块"]').click();
  await page.locator('button[title="蜂鸣器与时钟"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('蜂鸣器');
  expect(pageErrors).toEqual([]);
});

test('IoT and extension categories load on their first click', async ({
  page
}) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.locator('button[title="物联网"]').click();
  await page.locator('button[title="Wi-Fi"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('连接 WiFi 网络');

  await page.locator('button[title="扩展模块"]').click();
  await page.locator('button[title="灯带"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('LED');

  await expect(page.getByText('功能加载失败')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('AI vision category opens without a load failure', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.locator('button[title="人工智能"]').click();
  await page.locator('button[title="AI 视觉"]').click();
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('图像分类');
  await page.locator('button[title="AI 听觉"]').click();
  expect(pageErrors).toEqual([]);
  expect(
    await page.evaluate(() => {
      const item =
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getToolbox()
          .getSelectedItem();
      return {
        name: item?.getName(),
        contentCount: item?.getContents().length
      };
    })
  ).toEqual({ name: 'AI 听觉', contentCount: 23 });
  await expect(
    page.locator('.blocklyFlyout.blocklyToolboxFlyout')
  ).toContainText('初始化 SenseVoice 语音识别模型');
  await expect(page.getByText('功能加载失败')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('camera setup before power blocks generates lazy ordered hardware init', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.evaluate(async () => {
    await window.__COCOPI_WORKSPACE_API__.importXml(`
      <xml xmlns="https://developers.google.com/blockly/xml">
        <block type="ai_camera_init" x="20" y="20">
          <next>
            <block type="extension_servo_write_on_ai">
              <value name="degree">
                <shadow type="math_number">
                  <field name="NUM">90</field>
                </shadow>
              </value>
              <next>
                <block type="ai_motor_run">
                  <field name="motor_type">M1</field>
                  <field name="direction">pos</field>
                  <value name="speed">
                    <shadow type="math_number">
                      <field name="NUM">150</field>
                    </shadow>
                  </value>
                </block>
              </next>
            </block>
          </next>
        </block>
      </xml>
    `);
  });

  const code = await page.locator('.blockly-python-area').inputValue();
  expect(code).toContain('# cocopi2 singleton guard');
  expect(code).toContain('_cocopi_lock_fcntl.LOCK_EX');
  expect(code).not.toMatch(/^from CocoPi/m);
  expect(code.indexOf('cam = camera.Camera')).toBeLessThan(
    code.indexOf('_cocopi_get_servo(0).position(90)')
  );
  expect(code).toContain(
    '_cocopi_get_motor(65, "F").speedControl(abs(150))'
  );
});

test('Bluetooth subcategory exposes usable BLE transport blocks', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.locator('button[title="基础硬件"]').click();
  await page.locator('button[title="蓝牙"]').click();

  const flyout = page.locator('.blocklyFlyout.blocklyToolboxFlyout');
  await expect(flyout).toContainText('启用蓝牙');
  await expect(flyout).toContainText('连接蓝牙设备');
  await expect(flyout).toContainText('蓝牙发送');
  await expect(flyout).toContainText('最新收到的蓝牙数据');
  await expect(flyout).toContainText('启动蓝牙服务端');
  await expect(flyout).toContainText('蓝牙服务端发送');

  const generated = await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const power = workspace.newBlock('maixcam2_ble_power_on');
    power.initSvg();
    power.render();
    power.moveBy(80, 80);
    const connect = workspace.newBlock('maixcam2_ble_connect');
    connect.initSvg();
    connect.render();
    connect.moveBy(80, 160);
    return Boolean(connect.getField('ADDRESS_VALUE'));
  });
  expect(generated).toBe(true);
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.power_on\(\)/
  );
});

test('Bluetooth send and receive samples load and generate Python', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.getByRole('button', { name: '样例' }).click();
  let dialog = page.getByRole('dialog', { name: 'cocopi2 样例' });
  await dialog.getByRole('button', { name: /^蓝牙\s*3$/ }).click();
  await dialog.getByRole('button', { name: /蓝牙发送/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.scan\(3\)/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /while not app\.need_exit\(\):/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.send\(['"]Hello from cocopi2['"], True\)/
  );

  await page.getByRole('button', { name: '样例' }).click();
  dialog = page.getByRole('dialog', { name: 'cocopi2 样例' });
  await dialog.getByRole('button', { name: /^蓝牙\s*3$/ }).click();
  await dialog.getByRole('button', { name: /蓝牙接收/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.has_data\(\)/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.receive\(\)/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBle\.clear_received\(\)/
  );

  await page.getByRole('button', { name: '样例' }).click();
  dialog = page.getByRole('dialog', { name: 'cocopi2 样例' });
  await dialog.getByRole('button', { name: /^蓝牙\s*3$/ }).click();
  await dialog.getByRole('button', { name: /双机蓝牙服务端/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBleServer\.start\("cocopi2-BLE"/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBleServer\.send\(['"]Hello from cocopi2 server['"], True\)/
  );
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /_maixBleServer\.receive\(\)/
  );
});

test('workspace rail replaces legacy toolbar controls and exports a screenshot', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  const labels = await page
    .locator('.blockly-control-rail button')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label'))
    );
  expect(labels).toEqual([
    '撤销',
    '重做',
    '保存积木截图',
    '放大画布',
    '缩小画布',
    '复位画布视角',
    '回收站'
  ]);
  await expect(page.getByRole('button', { name: '撤销' })).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator('.blockly-control-rail button')
        .first()
        .evaluate((button) => button.getBoundingClientRect().width)
    )
    .toBe(29);

  await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const block = workspace.newBlock('math_number');
    block.initSvg();
    block.render();
    block.moveBy(120, 120);
  });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存积木截图' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.png$/);
});

test('dragging a block onto the toolbox deletes it', async ({ page }) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const block = workspace.newBlock('math_number');
    block.initSvg();
    block.render();
  });
  const before = await page.evaluate(
    () =>
      window.__COCOPI_BLOCKLY_WORKSPACE__?.getTopBlocks(false).length || 0
  );
  expect(before).toBeGreaterThan(0);
  const blockRect = await page.evaluate(() =>
    window.__COCOPI_BLOCKLY_WORKSPACE__
      .getTopBlocks(false)[0]
      .getSvgRoot()
      .getBoundingClientRect()
      .toJSON()
  );
  const toolbox = page.locator('[data-blockly-toolbox="true"]');
  const toolboxRect = await toolbox.boundingBox();
  await page.mouse.move(
    blockRect.x + Math.min(90, blockRect.width / 2),
    blockRect.y + 25
  );
  await page.mouse.down();
  await page.mouse.move(
    toolboxRect.x + toolboxRect.width / 2,
    toolboxRect.y + toolboxRect.height / 2,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__COCOPI_BLOCKLY_WORKSPACE__?.getTopBlocks(false).length || 0
      )
    )
    .toBe(before - 1);
});

test('reset restores scale and trash opens deleted-block flyout', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  const startScale = await page.evaluate(
    () => window.__COCOPI_BLOCKLY_WORKSPACE__.options.zoomOptions.startScale
  );
  await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const block = workspace.newBlock('math_number');
    block.initSvg();
    block.render();
    workspace.zoomCenter(2);
  });
  await page.getByRole('button', { name: '复位画布视角' }).click();
  await expect
    .poll(() =>
      page.evaluate(() => window.__COCOPI_BLOCKLY_WORKSPACE__.scale)
    )
    .toBeCloseTo(startScale, 1);

  const blockId = await page.evaluate(
    () => window.__COCOPI_BLOCKLY_WORKSPACE__.getTopBlocks(false)[0].id
  );
  await page.evaluate((id) => {
    window.__COCOPI_BLOCKLY_WORKSPACE__.getBlockById(id).dispose(true);
  }, blockId);
  await page.getByRole('button', { name: '回收站' }).click();
  await expect(
    page.locator('.blocklyFlyout.blocklyTrashcanFlyout')
  ).toContainText('0');
});

test('workspace wheel scroll and scrollbars remain available', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    for (let index = 0; index < 30; index += 1) {
      const block = workspace.newBlock('math_number');
      block.initSvg();
      block.render();
      block.moveBy(20, index * 90);
    }
    workspace.setScale(1.2);
    workspace.scrollCenter();
  });
  await expect(
    page.locator('.blocklyScrollbarVertical.blocklyMainWorkspaceScrollbar')
  ).toBeVisible();
  const scrollbarLayout = await page.evaluate(() => {
    const scrollbar = document.querySelector(
      '.blocklyScrollbarVertical.blocklyMainWorkspaceScrollbar'
    );
    const handle = scrollbar.querySelector('.blocklyScrollbarHandle');
    const background = scrollbar.querySelector('.blocklyScrollbarBackground');
    const rail = document.querySelector('.blockly-control-rail');
    return {
      scrollbarWidth: getComputedStyle(scrollbar).width,
      handleWidth: getComputedStyle(handle).width,
      backgroundDisplay: getComputedStyle(background).display,
      gap:
        scrollbar.getBoundingClientRect().left -
        rail.getBoundingClientRect().right
    };
  });
  expect(scrollbarLayout.scrollbarWidth).toBe('5px');
  expect(scrollbarLayout.handleWidth).toBe('5px');
  expect(scrollbarLayout.backgroundDisplay).toBe('none');
  expect(scrollbarLayout.gap).toBeGreaterThanOrEqual(14);
  await expect(page.locator('.blocklyFlyoutScrollbar').first()).toBeHidden();
  const before = await page.evaluate(
    () => window.__COCOPI_BLOCKLY_WORKSPACE__.scrollY
  );
  const canvas = page.locator('.blocklySvg');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 700);
  await expect
    .poll(() =>
      page.evaluate(() => window.__COCOPI_BLOCKLY_WORKSPACE__.scrollY)
    )
    .toBeLessThan(before);
});

test('AI code converts to custom blocks and backpack restores the program', async ({
  page
}) => {
  page.on('dialog', async (dialog) => {
    if (dialog.type() === 'prompt') {
      await dialog.accept('AI 测试程序');
    } else {
      await dialog.accept();
    }
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.__COCOPI_WORKSPACE_API__));

  const converted = await page.evaluate(() =>
    window.__COCOPI_WORKSPACE_API__.applyPythonCode(
      ['while True:', '    print(123)'].join('\n')
    )
  );
  expect(converted.code).toContain('while True:');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getAllBlocks(false)
          .some((block) => block.type === 'controls_whileUntil')
      )
    )
    .toBe(true);

  await page.getByRole('button', { name: '我的书包' }).click();
  await page.getByRole('button', { name: '保存当前程序' }).click();
  await expect(page.getByText('AI 测试程序')).toBeVisible();
  await page.getByRole('button', { name: '关闭书包' }).click();

  await page.evaluate(() => {
    window.__COCOPI_BLOCKLY_WORKSPACE__.clear();
  });
  await page.getByRole('button', { name: '我的书包' }).click();
  await page.getByRole('button', { name: '放入画布' }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getAllBlocks(false)
          .some((block) => block.type === 'controls_whileUntil')
      )
    )
    .toBe(true);
});

test('right-clicking a block stores it in the backpack', async ({ page }) => {
  page.on('dialog', async (dialog) => {
    if (dialog.type() === 'prompt') {
      await dialog.accept('测试积木片段');
    } else {
      await dialog.accept();
    }
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.waitForFunction(() => Boolean(window.__COCOPI_BLOCKLY_WORKSPACE__));
  const rect = await page.evaluate(() => {
    const workspace = window.__COCOPI_BLOCKLY_WORKSPACE__;
    const block = workspace.newBlock('math_number');
    block.initSvg();
    block.render();
    block.moveBy(160, 140);
    return block.getSvgRoot().getBoundingClientRect().toJSON();
  });

  await page.mouse.click(rect.x + 30, rect.y + 20, { button: 'right' });
  await page.getByText('存入书包', { exact: true }).click();
  await page.getByRole('button', { name: '我的书包' }).click();
  await expect(page.getByText('测试积木片段')).toBeVisible();
});

test('AI generation updates the graphical workspace automatically', async ({
  page
}) => {
  const generatedCode = [
    'from maix import display, image, app',
    'import time',
    'disp = display.Display()',
    'canvas = image.Image(320, 240, bg=image.COLOR_BLACK)',
    'print("[APP_READY]")',
    'while not app.need_exit():',
    '    canvas.clear()',
    '    canvas.draw_string(20, 20, "Hello", scale=2, color=image.Color.from_rgb(255,255,255), thickness=1)',
    '    disp.show(canvas)',
    '    time.sleep(0.05)'
  ].join('\n');

  await page.route('**/api/device/ssh/exec', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        code: 0,
        stdout: '__COCOPI_SSH_OK__\nmaixcam2-test\nLinux',
        stderr: ''
      })
    });
  });
  await page.route('**/api/ai/chat', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        content: generatedCode,
        code: generatedCode,
        model: 'mock-model'
      })
    });
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.getByRole('button', { name: '管理连接' }).click();
  const drawer = page.getByRole('dialog', { name: '设备连接' });
  await drawer.getByRole('button', { name: 'SSH (22)' }).click();
  await drawer.locator('input').last().fill('192.168.0.64');
  await drawer.getByRole('button', { name: '连接 SSH (22)' }).click();
  await expect(drawer.getByText('SSH (192.168.0.64:22)')).toBeVisible();
  await drawer.getByRole('button', { name: '关闭设备面板' }).click();

  await page.getByRole('button', { name: 'AI 编程' }).click();
  await page
    .getByRole('textbox', { name: 'AI 编程需求' })
    .fill('在屏幕上显示 Hello');
  await page.getByRole('button', { name: '生成代码' }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getAllBlocks(false)
          .map((block) => block.type)
      )
    )
    .toContain('controls_whileUntil');
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /while not app\.need_exit\(\):/
  );
});

test('current Python can be reconverted to native blocks without AI', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.getByText('只读', { exact: true }).click();
  await page.locator('.blockly-python-area').fill(
    ['frame = 0', 'while True:', '    frame += 1'].join('\n')
  );
  await page
    .getByRole('button', { name: '将当前 Python 转为积木' })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__COCOPI_BLOCKLY_WORKSPACE__.getAllBlocks(false).map(
          (block) => block.type
        )
      )
    )
    .toContain('controls_whileUntil');
  await expect(page.locator('.blockly-python-area')).toHaveValue(
    /frame = frame \+ 1/
  );
  await page.waitForTimeout(300);

  await page.locator('.blockly-python-area').fill(
    [
      'planets = [',
      '    (55, 4, 2.0, image.Color.from_rgb(180, 180, 180), 0.0),  # 水星',
      '    (85, 6, 3.2, image.Color.from_rgb(230, 200, 120), 1.2),   # 金星',
      ']'
    ].join('\n')
  );
  await page.waitForTimeout(300);
  await page
    .getByRole('button', { name: '将当前 Python 转为积木' })
    .click();
  const planetCode = await page.locator('.blockly-python-area').inputValue();
  expect(planetCode).toContain('planets = [');
  expect(planetCode).toContain(']');
  expect(planetCode).not.toContain('# 水星');
  expect(planetCode).not.toContain('# 金星');
});

test('AI network failure falls back cleanly and keeps conversion visible', async ({
  page
}) => {
  await page.route('**/api/device/ssh/exec', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        code: 0,
        stdout: '__COCOPI_SSH_OK__\nmaixcam2-test\nLinux',
        stderr: ''
      })
    });
  });
  await page.route('**/api/ai/chat', async (route) => {
    await route.abort('failed');
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.getByRole('button', { name: '管理连接' }).click();
  const drawer = page.getByRole('dialog', { name: '设备连接' });
  await drawer.getByRole('button', { name: 'SSH (22)' }).click();
  await drawer.locator('input').last().fill('192.168.0.64');
  await drawer.getByRole('button', { name: '连接 SSH (22)' }).click();
  await expect(drawer.getByText('SSH (192.168.0.64:22)')).toBeVisible();
  await drawer.getByRole('button', { name: '关闭设备面板' }).click();

  await page.getByRole('button', { name: 'AI 编程' }).click();
  await page
    .getByRole('textbox', { name: 'AI 编程需求' })
    .fill('画一只会动的小狗');
  await page.getByRole('button', { name: '生成代码' }).click();
  await expect(
    page.getByRole('button', { name: '将当前 Python 转为积木' })
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__COCOPI_BLOCKLY_WORKSPACE__
          .getAllBlocks(false)
          .some((block) => block.type === 'procedures_defnoreturn')
      )
    )
    .toBe(true);
  await page.getByRole('button', { name: '展开终端' }).click();
  await expect(page.getByText(/在线 AI 暂不可用/)).toBeVisible();
  await expect(page.getByText(/Failed to fetch/)).toHaveCount(0);
});

test('device actions live in the connection panel and AI actions require hardware', async ({
  page
}) => {
  await page.route('**/api/device/ssh/exec', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        code: 0,
        stdout: '__COCOPI_SSH_OK__\nmaixcam2-test\nLinux',
        stderr: ''
      })
    });
  });
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await expect(page.locator('header button[title="运行"]')).toHaveCount(0);
  await expect(
    page.locator('header button[aria-label="设备连接"]')
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'AI 编程' }).click();
  await expect(page.getByRole('button', { name: '生成代码' })).toBeDisabled();
  await expect(
    page.getByRole('button', { name: '生成并运行' })
  ).toBeDisabled();

  await page.getByRole('button', { name: '管理连接' }).click();
  const drawer = page.getByRole('dialog', { name: '设备连接' });
  await drawer.getByRole('button', { name: 'SSH (22)' }).click();
  await drawer.locator('input').last().fill('192.168.0.64');
  await drawer.getByRole('button', { name: '连接 SSH (22)' }).click();
  await expect(drawer.getByText('SSH (192.168.0.64:22)')).toBeVisible();
  await drawer.getByRole('button', { name: '关闭设备面板' }).click();

  const rightPanel = page.locator('.blockly-right-order');
  await expect(rightPanel).not.toContainText('USB 调试或局域网 SSH 22');
  for (const name of ['上传', '运行', '停止', '重启']) {
    await expect(rightPanel.getByRole('button', { name })).toBeVisible();
  }
  await expect
    .poll(() =>
      rightPanel
        .getByRole('button', { name: '上传' })
        .evaluate((button) => getComputedStyle(button).flexDirection)
    )
    .toBe('row');
  await page.getByRole('button', { name: 'AI 编程' }).click();
  await expect(page.getByRole('button', { name: '生成代码' })).toBeEnabled();
  await expect(
    page.getByRole('button', { name: '生成并运行' })
  ).toBeEnabled();
});

test('opening connections does not run diagnostics until requested', async ({
  page
}) => {
  let healthRequests = 0;
  await page.route('**/api/device/ssh/health', async (route) => {
    healthRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, code: 0, stdout: 'ok' })
    });
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.getByRole('button', { name: '管理连接' }).click();
  await page.waitForTimeout(600);
  expect(healthRequests).toBe(0);

  await page.getByRole('button', { name: '打开连接诊断' }).click();
  await expect(
    page.getByRole('dialog', { name: '连接诊断' })
  ).toBeVisible();
  await expect.poll(() => healthRequests).toBe(1);
});

test('language switching localizes built-in and legacy blocks', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();

  await page.locator('select').selectOption('en');
  await expect(
    page.locator('button[title="Logic"]')
  ).toBeVisible();
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.waitForFunction(
    () =>
      document.documentElement.lang === 'en' &&
      Boolean(window.__COCOPI_BLOCKLY_WORKSPACE__)
  );
  await page.locator('button[title="Logic"]').click();
  const flyout = page.locator('.blocklyFlyout.blocklyToolboxFlyout');
  await expect(flyout).toContainText('if');
  await expect(flyout).not.toContainText('MESSAGE0');
  await expect(flyout).not.toContainText('TOOLTIP');
});

test('diagnostics show local checks before the SSH probe finishes', async ({
  page
}) => {
  await page.route('**/api/device/ssh/health', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, code: 0, stdout: 'ok' })
    });
  });

  await page.goto('/?lang=zh-hans#blocks');
  await expect(page.locator('.blocklySvg')).toBeVisible();
  await page.getByRole('button', { name: '管理连接' }).click();
  await page.getByRole('button', { name: '打开连接诊断' }).click();
  const dialog = page.getByRole('dialog', { name: '连接诊断' });
  await expect(dialog).toContainText('HTTPS 安全上下文');
  await expect(dialog).toContainText('云端访问设备 SSH');
  await expect(dialog).toContainText('正常', { timeout: 5_000 });
});

test('simulation waits for viewport and remains interactive', async ({
  page
}) => {
  await page.goto('/?lang=zh-hans');
  await expect(page.locator('iframe')).toHaveCount(0);

  await page.evaluate(() => {
    const main = document.querySelector('main');
    main.scrollTop = main.scrollHeight;
  });
  const frame = page.frameLocator('iframe');
  await expect(page.locator('iframe')).toHaveCount(1);
  await expect(frame.locator('#scene-canvas')).toBeVisible();

  const before = await frame.locator('#zoom-pct').textContent();
  const canvas = frame.locator('#scene-canvas');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -500);
  await expect
    .poll(() => frame.locator('#zoom-pct').textContent())
    .not.toBe(before);
});
