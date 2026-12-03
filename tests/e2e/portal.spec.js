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
