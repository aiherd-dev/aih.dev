const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:4173/';

async function checkArchitecture(page, widths) {
  const loaded = page.waitForResponse(base + 'arch/');
  await page.locator('#how a[href="/arch/"]').click();
  await page.waitForURL(base + 'arch/');
  const response = await loaded;
  assert.equal(response.status(), 200);
  // Prevent injected analytics scripts that conflict with the site's script policy.
  if (new URL(base).hostname === 'aih.dev') {
    assert.match(response.headers()['cache-control'], /\bno-transform\b/);
  }
  await page.evaluate(() => document.fonts.ready);
  const diagrams = page.locator('.dg svg[role=img]:visible');
  for (const width of [...widths, 355, 515, 516, 631, 1082, 1083, 1266]) {
    await page.setViewportSize({width, height:800});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'arch overflows at ' + width);
    assert.equal(await diagrams.count(), 4);
    const issues = await diagrams.evaluateAll(svgs => {
      const issues = [];
      for (const svg of svgs) {
        const bounds = svg.getBoundingClientRect();
        if (!svg.querySelector('title')?.textContent) issues.push('Missing diagram title');
        const boxes = [];
        for (const label of svg.querySelectorAll('text')) {
          // SVG font-size is in viewBox units. Check the size actually displayed.
          const px = parseFloat(getComputedStyle(label).fontSize) * label.getScreenCTM().a;
          if (px < 12) issues.push(label.textContent + ' is only ' + px + 'px');
          const box = label.getBoundingClientRect();
          if (box.left < bounds.left || box.right > bounds.right ||
              box.top < bounds.top || box.bottom > bounds.bottom) issues.push('Clipped ' + label.textContent);
          if (boxes.some(b => b.left < box.right && b.right > box.left &&
                              b.top < box.bottom && b.bottom > box.top)) issues.push('Overlap at ' + label.textContent);
          boxes.push(box);
        }
      }
      return issues;
    });
    assert.deepEqual(issues, [], 'Diagram at ' + width + 'px: ' + issues.join(', '));
  }

  // Exercise the fallback in engines that normally support context-stroke.
  await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      for (const [index, rule] of [...sheet.cssRules].entries()) {
        if (rule instanceof CSSSupportsRule && rule.conditionText.includes('context-stroke')) {
          sheet.deleteRule(index);
          return;
        }
      }
    }
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({width, height:800});
    const tips = await diagrams.locator('[marker-end]').evaluateAll(arrows => arrows.map(arrow => {
      const id = arrow.getAttribute('marker-end').match(/^url\(#(.+)\)$/)[1];
      return getComputedStyle(document.getElementById(id).querySelector('.tip')).fill;
    }));
    assert.equal(tips.length, 11);
    assert(tips.every(fill => fill !== 'none' && fill !== 'context-stroke'), 'Missing fallback arrowhead');
  }
  await page.locator('#transport a[href="/#relay"]').click();
  await page.locator('#relay .step:visible').first().waitFor();
}

async function checkRecovery(page, widths) {
  async function checkVideo() {
    const video = page.locator('.recovery-video video[controls][playsinline]');
    await video.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
    await video.evaluate(el => { el.textTracks[0].mode = 'hidden'; });
    await page.waitForFunction(() => {
      const el = document.querySelector('video');
      return el.textTracks[0].cues?.length === 7;
    });
    assert(await video.evaluate(el => el.videoWidth === 1100 && Math.abs(el.duration - 40) < 1));
    assert.equal(await video.locator('track[kind=captions]').getAttribute('srclang'), 'en');
  }
  await checkVideo();
  const loaded = page.waitForResponse(base + 'eternal-tcp/');
  await page.locator('#recovery a[href="/eternal-tcp/"]').click();
  await page.waitForURL(base + 'eternal-tcp/');
  const response = await loaded;
  assert.equal(response.status(), 200);
  if (new URL(base).hostname === 'aih.dev') {
    assert.match(response.headers()['cache-control'], /\bno-transform\b/);
    assert.match(response.headers()['content-security-policy'], /media-src 'self'/);
  }
  assert.equal(await page.locator('h1').innerText(), 'Eternal TCP.');
  assert.match(await page.locator('#forwarding').innerText(), /aih ssh studio -N -L 127.0.0.1:8080:127.0.0.1:3000/);
  await checkVideo();
  await page.evaluate(() => document.fonts.ready);
  for (const width of widths) {
    await page.setViewportSize({width, height:800});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'TCP page overflows at ' + width);
  }
  for (const start of [32, 0, 9.1, 16.38]) {
    await page.locator('.chapters [data-start="' + start + '"]').click();
    await page.waitForFunction(time => {
      const video = document.querySelector('video');
      return !video.paused && !video.seeking && video.currentTime >= time && video.currentTime < time + 2;
    }, start);
    await page.locator('video').evaluate(el => el.pause());
  }
}

async function checkFaq(page, widths) {
  const faq = base + 'faq/';
  const loaded = page.waitForResponse(faq);
  await page.getByRole('navigation', {name:'Main'}).getByRole('link', {name:'FAQ'}).click();
  await page.waitForURL(faq);
  const response = await loaded;
  assert.equal(response.status(), 200);
  if (new URL(base).hostname === 'aih.dev') {
    assert.match(response.headers()['cache-control'], /\bno-transform\b/);
  }
  assert.equal(await page.locator('header [aria-current="page"]').innerText(), 'FAQ');
  assert.deepEqual(await page.locator('main h2').allTextContents(),
    ['Why HTTP?', 'How does it work?', 'Is it safe?', 'Why do I need to log in?']);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [...widths, 379, 480, 481, 640, 641]) {
    await page.setViewportSize({width, height:800});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'FAQ overflows at ' + width);
    assert(await page.locator('header a[href="/faq/"]').isVisible());
  }
  await page.locator('#security a[href="/arch/#transport"]').click();
  await page.waitForURL(base + 'arch/#transport');
  await page.locator('#transport').waitFor();
  await page.locator('footer a[href="/faq/"]').click();
  await page.locator('#login a[href="/#relay"]').click();
  await page.locator('#relay .step-next').waitFor();
  assert.equal(await page.locator('#relay .step:visible').count(), 1);
  assert(await page.locator('header a[href="/faq/"]').isVisible());
}

async function main() {
  const browser = await chromium.launch({channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
  try {
    const page = await browser.newPage({permissions: ['clipboard-read', 'clipboard-write']});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.setDefaultTimeout(5000);
    const response = await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('h1').textContent(), 'Tunnel everything over HTTP.');
    assert(await page.evaluate(() => Array.from(document.images).every(img => img.naturalWidth > 0)));
    const icon = await page.locator('link[rel="icon"]').getAttribute('href');
    assert.equal(icon, '/icon.png');
    assert.deepEqual(await page.locator('.brand img').evaluateAll(images =>
      images.map(img => img.getAttribute('src'))), [icon, icon]);

    async function checkCopy(locator, expected) {
      await locator.click();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
    }
    const install = 'brew install aiherd-dev/aiherd/aih';
    const linuxInstall = 'curl -fsSL https://aih.dev/install.sh | bash &&\nexport PATH="$PATH:$HOME/.local/bin"';
    assert(!(await page.content()).includes('.local/bin/aih'));
    assert.equal(await page.locator('code').filter({hasText:'export PATH='}).count(), 3);
    await checkCopy(page.locator('#brew button'), install);
    const powershell = 'Invoke-RestMethod https://aih.dev/install.ps1 | Invoke-Expression';
    const pipe = String.raw` --socket \\.\pipe\aih-cli`;
    const winPair = "Read-Host 'Pairing link' | aih conn add - --name studio";
    await page.locator('#powershell-tab').click();
    await checkCopy(page.locator('#powershell button'), powershell);
    await checkCopy(page.locator('.lead:has(a[href="#expose"]) button'), 'aih expose' + pipe + ' create http://localhost:3000');
    assert(await page.locator('.lead:has(a[href="#share"])').isHidden());
    await checkCopy(page.locator('.lead:has(a[href="#rdp"]) button'), 'aih rdp');
    await page.locator('#powershell a').click();
    const hostWindows = page.locator('#host-windows');
    await checkCopy(hostWindows.locator('button').first(), powershell);
    await checkCopy(hostWindows.locator('button').nth(1), 'aih serve' + pipe);
    await checkCopy(hostWindows.locator('button').last(), 'aih login' + pipe);
    const joinHost = page.locator('.setup li:nth-child(2) > div:first-child button');
    await checkCopy(joinHost, 'aih join' + pipe);
    await checkCopy(page.locator('#windows button').first(), powershell);
    await checkCopy(page.locator('#windows button').last(), winPair);
    await page.locator('#host-linux-tab').click();
    await checkCopy(joinHost, 'aih join');
    await checkCopy(page.locator('#windows button').last(), winPair);
    await page.locator('#host-windows-tab').click();
    await page.locator('#mac-tab').click();
    await checkCopy(joinHost, 'aih join' + pipe);
    await checkCopy(page.locator('#mac button').last(), 'aih conn add - --name studio');
    await page.locator('#powershell-tab').click();
    await page.locator('#expose-tab').click();
    assert.equal(await page.locator('#expose a').first().getAttribute('href'), 'https://web.aiherd.dev/expose/');
    await checkCopy(page.locator('#expose button').first(), 'aih expose' + pipe + ' create http://localhost:3000 --expires 30m');
    await checkCopy(page.locator('#expose button').last(), "aih expose connect (Read-Host 'Private link')");
    await page.locator('#docker-tab').click();
    await checkCopy(page.locator('#docker .step:visible .copy'), 'aih invite' + pipe + ' --name devbox');
    const origin = 'https://node.tail1234.ts.net:8443';
    const hash = 'a1b2c3d4'.repeat(8);
    const setupURL = origin + '/v1/swarm/' + hash;
    const swarmArg = " --swarm 'magnet:?xt=urn:aih:swarm:" + hash + "&x.aih.bootstrap=" + origin + "'";
    const relayStep = page.locator('#relay .step:visible');
    const relayNext = page.locator('#relay .step-next');
    const relayBack = page.locator('#relay .step-back');
    const address = page.locator('#relay-address');
    const digest = page.locator('#relay-hash');
    const short = page.locator('#relay-short');
    await page.locator('#relay-tab').click();
    await relayNext.click();
    assert(await page.locator('#relay .windows-host').isVisible());
    assert(await page.locator('#relay .unix-host').isHidden());
    await address.fill(setupURL);
    assert(await digest.isHidden());
    await checkCopy(relayStep.locator('.copy'), 'aih serve' + pipe + swarmArg);
    await short.check();
    await checkCopy(relayStep.locator('.copy'), 'aih serve' + pipe + ' --swarm ' + setupURL);
    await relayNext.click();
    await checkCopy(relayStep.locator('.copy'), 'aih join' + pipe);
    await relayNext.click();
    await checkCopy(relayStep.locator('.copy'), winPair);
    await relayBack.click();
    await relayBack.click();
    await short.uncheck();
    await address.fill('');
    assert(await digest.isVisible());
    await digest.fill(hash);
    for (const invalid of ["https://x.tail.ts.net' && echo injected", origin + '/?s=secret', 'aih+relay://node.tail.ts.net?s=secret', 'https://node.tail.ts.net:65536', 'https://user@node.tail.ts.net']) {
      await address.fill(invalid);
      assert(await relayStep.locator('.copy').isHidden());
      assert(!(await page.locator('#relay-serve').textContent()).includes(invalid));
    }
    await address.fill(origin);
    await digest.fill(hash.slice(1));
    assert(await relayStep.locator('.copy').isHidden());
    await digest.fill('');
    await address.fill('');
    await relayBack.click();
    for (const width of [1440, 960, 901, 720, 430, 390, 320]) {
      await page.setViewportSize({width, height:820});
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Windows overflows at ' + width);
      assert(await page.locator('.install-platform a').evaluateAll(links =>
        new Set(links.map(link => link.offsetTop)).size === 1), 'Installer tabs wrap at ' + width);
    }
    await page.setViewportSize({width:1280, height:820});
    await page.locator('#curl-tab').click();
    await checkCopy(page.locator('#curl button'), linuxInstall);
    await checkCopy(page.locator('.lead:has(a[href="#shell"]) button'), 'aih ssh studio');
    await page.locator('#curl a').click();
    await page.locator('#host-linux').waitFor({state:'visible'});
    await page.locator('#docker-tab').click();
    const docker = ['aih invite --name devbox', 'docker exec -it devbox bash --norc +o history', 'aih ssh devbox'];
    const screen = page.locator('#docker .step:visible');
    const next = page.locator('#docker .step-next');
    const back = page.locator('#docker .step-back');
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({width, height:width === 320 ? 568 : 820});
      let invite, pin;
      for (let step = 1; step <= 5; step++) {
        assert.equal(await screen.count(), 1);
        assert.equal(await page.locator('#docker .step-count span').first().textContent(), 'Step ' + step + ' of 5');
        assert.equal(await back.isDisabled(), step === 1);
        assert.equal(await next.innerText(), step === 5 ? 'Replay' : 'Next');
        assert.equal(new URL(page.url()).hash, '#docker');
        assert(await screen.evaluate(el => el.scrollWidth <= el.clientWidth && el.querySelector('pre').scrollWidth <= el.clientWidth));
        const terminal = await screen.locator('figcaption').innerText();
        assert(terminal.includes('Terminal ' + ([2,3].includes(step) ? 2 : 1)));
        const command = [docker[0], docker[1], null, null, docker[2]][step-1];
        assert.equal(await screen.locator('.copy').count(), command ? 1 : 0);
        if (command) await checkCopy(screen.locator('.copy'), command);
        if (step === 1) {
          invite = await screen.locator('.invite-command').innerText();
          assert.equal(invite, "curl -fsSL https://aiherd.dev/install.sh | bash -s -- serve --invite 'aih+relay://relay.example?s=…' --invite-name 'devbox'");
          assert.match(await screen.innerText(), /The invite is good for 10 minutes/);
        } else if (step === 3) {
          assert.equal(await screen.locator('.invite-command').innerText(), invite);
          pin = await screen.locator('.pin').innerText();
          assert.match(pin, /^\d{3}$/);
          assert((await screen.innerText()).includes('Pairing code ' + pin));
        } else if (step === 4) {
          assert.equal(await screen.locator('.pin').innerText(), pin);
          assert.match(await screen.innerText(), /Device paired\.\s+Added devbox to your account/);
          assert.equal(await page.evaluate(() => navigator.clipboard.readText()), docker[1]);
        }
        await next.click();
      }
      assert(await back.isDisabled());
      await next.press('Enter');
      await back.press('Space');
      assert(await back.isDisabled());
      assert(await next.evaluate(el => el === document.activeElement));
    }
    await page.setViewportSize({width:1280, height:820});
    await page.locator('#brew-tab').click();
    assert.equal(new URL(page.url()).hash, '#docker');
    assert.deepEqual(await page.locator('#docker .local').allTextContents(), docker);
    const source = 'https://github.com/aiherd-dev/aih';
    const sourceLink = page.getByRole('link', {name:'Source on GitHub (MIT)'});
    assert.equal(await sourceLink.getAttribute('href'), source);
    assert.equal(await sourceLink.textContent(), '');
    const githubIcon = sourceLink.locator('img[src="/github.svg"][alt=""]');
    assert.equal(await page.locator('footer a:text("GitHub")').getAttribute('href'), source);
    const relayCommands = [
      'curl -fsSLo install-relay.sh https://aiherd.dev/install-relay.sh &&\nbash install-relay.sh',
      'aih serve' + swarmArg,
      'aih join' + swarmArg,
      'aih conn add - --name studio',
      'aih ssh studio'
    ];
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({width, height:width === 320 ? 568 : 820});
      await page.locator('#relay-tab').click();
      let link, pin;
      for (const [i, command] of relayCommands.entries()) {
        assert.equal(await relayStep.count(), 1);
        assert.equal(await page.locator('#relay .step-count span').first().innerText(), 'Step ' + (i + 1) + ' of 5');
        assert.equal(await page.locator('#relay .step-back').isDisabled(), i === 0);
        assert.equal(await relayNext.innerText(), i === 4 ? 'Replay' : 'Next');
        assert.equal(new URL(page.url()).hash, '#relay');
        assert(await relayStep.evaluate(el => el.scrollWidth <= el.clientWidth && [...el.querySelectorAll('pre')].every(pre => pre.scrollWidth <= el.clientWidth)));
        if (i === 0) {
          assert.deepEqual(await relayStep.locator('mark').allTextContents(), ['https://relay.example.ts.net', '92b8…e314']);
          assert.match(await relayStep.innerText(), /Keep relay\.key on the relay/);
        }
        if (i === 1) {
          await digest.fill('');
          assert(await relayStep.locator('.copy').isHidden());
          await address.fill(origin + '/');
          await digest.fill(hash.toUpperCase());
          assert(await relayStep.evaluate(el => el.scrollWidth <= el.clientWidth));
        }
        await checkCopy(relayStep.locator('.copy'), command);
        if (i === 2) {
          link = await relayStep.locator('mark').innerText();
          assert.equal(link, 'aih+relay://relay.example.ts.net?s=…&g=…');
          await page.locator('#docker-tab').click();
          assert(await back.isDisabled());
          await page.locator('#relay-tab').click();
          assert.equal(await relayStep.locator('mark').innerText(), link);
        }
        if (i === 3) {
          assert.equal(await relayStep.locator('mark').first().innerText(), link);
          pin = await relayStep.locator('.pin').innerText();
          assert.match(pin, /^\d{3}$/);
        }
        if (i === 4) {
          assert.equal(await relayStep.locator('.pin').innerText(), pin);
          assert.match(await relayStep.innerText(), /Device paired\.[\s\S]+Saved studio/);
        }
        await relayNext.click();
      }
      assert(await page.locator('#relay .step-back').isDisabled());
    }
    await page.setViewportSize({width:1280, height:820});
    const commands = {
      expose: 'aih expose create http://localhost:3000',
      share: 'aih share ./report.md',
      shell: 'aih ssh studio'
    };
    for (const [id, command] of Object.entries(commands)) {
      const row = page.locator('.lead').filter({has:page.locator('a[href="#' + id + '"]')});
      await checkCopy(row.getByRole('button', {name:'Copy ' + command, exact:true}), command);
      await row.locator('a').click();
      await page.locator('#' + id).waitFor({state:'visible'});
      assert.equal(new URL(page.url()).hash, '#' + id);
    }
    const exampleIcons = {
      expose: 'app', share: 'link', shell: 'terminal', docker: 'container', relay: 'network', forward: 'port',
      'copy-file': 'file', 'sync-files': 'sync', git: 'branch', rdp: 'desktop'
    };
    assert.equal(await page.locator('.tabs a').count(), Object.keys(exampleIcons).length);
    const widths = [1440, 1024, 912, 901, 900, 768, 601, 600, 550, 430, 390, 380, 320];
    for (const width of widths) {
      await page.setViewportSize({width, height: 820});
      assert(await githubIcon.isVisible());
      const target = await sourceLink.boundingBox();
      assert(target.width >= 44 && target.height >= 44, 'GitHub tap target shrank at ' + width);
      const headerFits = await page.locator('.top').evaluate(header => {
        const links = [...header.querySelectorAll('nav a')].filter(a => a.getClientRects().length);
        return links[0].getBoundingClientRect().left - header.querySelector('.brand').getBoundingClientRect().right >= 12 &&
          links.every(a => {
            const range = document.createRange();
            range.selectNodeContents(a);
            return range.getClientRects().length === 1;
          });
      });
      assert(headerFits, 'Header overlaps or wraps at ' + width);
      const orientation = width > 900 ? 'vertical' : 'horizontal';
      await page.locator('.tabs[aria-orientation="' + orientation + '"]').waitFor();
      for (const [id, symbol] of Object.entries(exampleIcons)) {
        const tab = page.locator('#' + id + '-tab');
        const icon = tab.locator('svg[aria-hidden="true"] use');
        assert.equal(await icon.getAttribute('href'), '#' + symbol);
        assert(await icon.isVisible(), id + ' icon missing at ' + width);
        await tab.click();
        assert.equal(await page.locator('article:visible').getAttribute('id'), id);
        assert.equal(new URL(page.url()).hash, '#' + id);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ' overflows at ' + width);
        // With only one article visible, empty grid tracks must not push the next section down.
        const extraGap = await page.evaluate(() => {
          const bottom = selector => document.querySelector(selector).getBoundingClientRect().bottom;
          const padding = parseFloat(getComputedStyle(document.querySelector('#examples')).paddingBottom);
          return bottom('#examples') - padding - Math.max(bottom('.tabs'), bottom('article:not([hidden])'));
        });
        assert(Math.abs(extraGap) < 1, id + ' has ' + extraGap + 'px of extra space at ' + width);
        if (width === 390) {
          const article = page.locator('#' + id);
          const commands = await article.locator('.local:not([data-reads-clipboard]):visible').allTextContents();
          const buttons = await article.locator('.copy:visible').all();
          assert.equal(buttons.length, commands.length);
          for (const [i, button] of buttons.entries()) {
            assert(!commands[i].includes('$ '));
            await checkCopy(button, commands[i]);
          }
        }
      }
    }
    async function checkExample(id) {
      assert.equal(await page.locator('article:visible').getAttribute('id'), id);
      assert.equal(await page.locator('.tabs a:focus').getAttribute('id'), id + '-tab');
      for (const selector of ['#' + id + '-tab', '#' + id + ' h2']) {
        const box = await page.locator(selector).boundingBox();
        assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height, selector + ' offscreen');
      }
    }
    async function checkKey(key, id) {
      await page.keyboard.press(key);
      await checkExample(id);
    }
    await checkKey('ArrowRight', 'expose');
    await checkKey('ArrowDown', 'shell');
    await checkKey('ArrowDown', 'relay');
    await checkKey('ArrowUp', 'shell');
    await checkKey('ArrowUp', 'expose');
    await page.setViewportSize({width:768, height:820});
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.tabs')).gridTemplateColumns.split(' ').length === 5);
    await checkKey('ArrowDown', 'forward');
    await checkKey('ArrowUp', 'expose');
    await page.setViewportSize({width:1280, height:720});
    await page.locator('.tabs[aria-orientation="vertical"]').waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    await checkKey('End', 'rdp');
    await checkKey('ArrowUp', 'git');
    await checkKey('ArrowDown', 'rdp');
    await checkKey('Home', 'expose');
    await checkKey('ArrowUp', 'rdp');
    await checkKey('ArrowDown', 'expose');
    // Keep the reader's position if the new heading and the chosen tab already fit.
    await page.locator('#examples').evaluate(el => el.scrollIntoView({block:'start'}));
    await page.evaluate(() => scrollBy(0, -120));
    const before = await page.evaluate(() => scrollY);
    await page.locator('#docker-tab').click();
    assert.equal(await page.evaluate(() => scrollY), before);
    // Switch to a shorter panel while only the bottom of the sidebar is visible.
    await page.locator('#rdp-tab').evaluate(tab => tab.scrollIntoView({block:'start'}));
    await page.locator('#rdp-tab').click();
    await checkExample('rdp');
    await page.setViewportSize({width:1024, height:360});
    await checkKey('Home', 'expose');
    await checkKey('End', 'rdp');
    await page.setViewportSize({width:1280, height:720});
    assert.deepEqual(await page.locator('#forward .local').evaluateAll(lines =>
      lines.map(line => line.dataset.on)), ['laptop · T1', 'laptop · T2']);
    assert.equal(await page.locator('#rdp-tab small').textContent(), 'aih rdp');
    assert.match(await page.locator('#rdp').innerText(), /RDP packets over encrypted HTTP/);
    assert.equal(await page.locator('#rdp pre').textContent(), 'aih rdp');
    await checkCopy(page.locator('#rdp button'), 'aih rdp');
    const explainer = page.locator('#how');
    assert.equal(await explainer.locator('details').count(), 0);
    assert.match(await explainer.innerText(), /pre-shared key[\s\S]+aih-relay[\s\S]+WebAssembly[\s\S]+temporary URL/);
    await page.locator('.button').click();
    await checkCopy(page.locator('#host-mac button').first(), install + ' &&\naih serve');
    await checkCopy(page.locator('#host-mac button').last(), 'aih login');
    const brewLogin = page.locator('#host-mac p').filter({hasText:'Homebrew login instructions'});
    assert.equal(await brewLogin.innerText(), 'Homebrew login instructions');
    assert((await brewLogin.locator('a').getAttribute('href')).endsWith('#install-the-command-line-only'));
    await page.locator('#host-linux-tab').click();
    assert(await page.locator('#host-linux').isVisible());
    assert(!(await page.locator('#host-mac').isVisible()));
    const pair = 'aih conn add - --name studio';
    await checkCopy(page.locator('#host-linux button').first(), linuxInstall);
    await checkCopy(page.locator('#host-linux button').last(), 'aih login');
    await checkCopy(page.locator('.setup li:nth-child(2) > div:first-child button'), 'aih join');
    await checkCopy(page.locator('#mac button').first(), install);
    await checkCopy(page.locator('#mac button').last(), pair);
    await checkCopy(page.locator('.setup li:last-child button'), 'aih ssh studio');
    await checkCopy(page.locator('.lead:has(a[href="#shell"]) button'), 'aih ssh studio');
    await page.locator('#host-mac-tab').click();
    await page.locator('#linux-tab').click();
    assert(await page.locator('#linux').isVisible());
    assert(!(await page.locator('#mac').isVisible()));
    await checkCopy(page.locator('#linux button').first(), linuxInstall);
    await checkCopy(page.locator('#linux button').last(), pair);
    await checkCopy(page.locator('.setup li:last-child button'), 'aih ssh studio');
    await checkCopy(page.locator('.lead:has(a[href="#shell"]) button'), 'aih ssh studio');
    await page.locator('.setup a[href="#share"]').click();
    await page.locator('#share').waitFor({state:'visible'});
    assert.match(await page.locator('#share').innerText(), /prints a temporary, read-only URL/);
    assert.match(await page.locator('#share .output').first().innerText(), /^https:\/\/share\.aiherd\.dev\/#/);
    assert.equal(await page.locator('#share .output').last().innerText(), 'Downloaded report.md');
    const download = page.locator('#share .local[data-on="teammate"]');
    assert.equal(await download.textContent(), 'aih share -g');
    assert.equal(await download.locator('button').count(), 0);
    await checkCopy(page.locator('#share button').first(), 'aih share ./report.md --expires 2h');
    await checkCopy(page.locator('#share button').last(), 'aih share ./screenshots --expires 30m');
    await page.locator('#rdp-tab').click();
    await checkCopy(page.locator('#rdp button'), 'aih rdp');
    for (const id of ['forward', 'share', 'expose', 'docker', 'relay', 'rdp']) {
      await page.goto(base + '#' + id);
      await page.reload();
      assert.equal(await page.locator('article:visible').getAttribute('id'), id);
    }
    await page.goto(base + '#powershell');
    await page.reload();
    assert(await page.locator('#host-windows').isVisible());
    assert(await page.locator('#windows').isVisible());
    await checkCopy(joinHost, 'aih join' + pipe);
    const fallback = await browser.newPage({javaScriptEnabled:false});
    await fallback.goto(base + '#docker');
    assert.equal(await fallback.locator('#docker .step:visible').count(), 5);
    assert.equal(await fallback.locator('#relay .step:visible').count(), 5);
    assert.equal(await fallback.locator('.step-controls').count(), 0);
    assert(await fallback.locator('header a[href="' + source + '"]').isVisible());
    assert.equal(await fallback.locator('#powershell code').textContent(), powershell);
    await fallback.locator('h1').getByRole('link', {name:'over HTTP.', exact:true}).click();
    await fallback.waitForURL(base + 'faq/#why-http');
    assert.equal(await fallback.locator('#why-http h2').innerText(), 'Why HTTP?');
    const faqResponse = await fallback.goto(base + 'faq');
    assert.equal(faqResponse.status(), 200);
    assert.equal(await fallback.locator('.faq section:visible').count(), 4);
    await fallback.close();
    await checkArchitecture(page, widths);
    // A first visit must support jumping straight to the last chapter,
    // even when the server only supplies whole files and the cache is cold.
    await page.context().route('**/ssh-recovery.mp4', route => route.continue());
    await checkRecovery(page, widths);
    await checkFaq(page, widths);
    assert.deepEqual(errors, []);
    console.log('All examples, FAQ, relay commands, video playback, captions, spacing, copy buttons, keyboard navigation, setup, deep links and ' + widths.length + ' viewport sizes passed.');
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error);process.exitCode=1});
